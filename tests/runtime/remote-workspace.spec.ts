import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdtemp, mkdir, realpath, readFile, writeFile, rm } from 'node:fs/promises';
import { createConnection } from 'node:net';
import { basename, join, resolve } from 'node:path';
import { randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import { connectionFor, SshWorkspace } from '../../src/runtime/workspace/SshWorkspace.js';
import { saveConnection, registerRemoteProject, readRemoteProject } from '../../src/runtime/workspace/registry.js';
import { prepareRemoteAttachments } from '../../src/runtime/workspace/remoteAttachments.js';
import { createTaskCreateTool, createTaskOutputTool, createTaskWaitTool } from '../../src/tool/builtin/taskTools.js';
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

const options = { skip: !existsSync(binary), timeout: 30_000 };

async function fixture(t: TestContext) {
  const base = await realpath(await mkdtemp('/tmp/pdws-'));
  const generation = 'b'.repeat(64), server = join(base, 'worker');
  const root = join(base, 'server'), home = join(base, 'home'), state = join(server, 'run', generation.slice(0, 20));
  await mkdir(root); await mkdir(home);
  const worker = spawn(binary, ['serve', server, generation], { stdio: 'ignore' });
  let socket: ReturnType<typeof createConnection> | undefined;
  let release: (() => void) | undefined;
  t.after(async () => {
    release?.();
    socket?.destroy();
    if (worker.exitCode === null && !worker.signalCode && worker.pid) {
      const exited = new Promise<void>(resolve => worker.once('exit', () => resolve()));
      worker.kill();
      await exited;
    }
    await rm(base, { recursive: true, force: true });
  });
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
  const call = (method: string, params = {}, options?: { signal?: AbortSignal }) => new Promise<any>((resolve, reject) => {
    // Match SshConnection.call before dispatch, including empty checkpoint scans.
    options?.signal?.throwIfAborted();
    const id = randomUUID(); const timer = setTimeout(() => reject(new Error(`Timeout: ${method}`)), 5000);
    pending.set(id, { resolve: value => { clearTimeout(timer); resolve(value); }, reject: error => { clearTimeout(timer); reject(error); } });
    socket!.write(JSON.stringify({ id, epoch, method, params }) + '\n');
  });
  const hello = await call('hello'); epoch = hello.epoch;
  const profile = await saveConnection(home, { name: 'Synthetic Linux', host: 'example.test' });
  const connection = connectionFor(home, profile.id);
  release = () => connection.dispose();
  connection.connect = async () => hello;
  connection.call = call;
  const { projectKey } = await registerRemoteProject(home, profile.id, root, 'Remote fixture');
  const workspace = new SshWorkspace(connection, root);
  const registry = createBuiltinRegistry({ agent: false, webSearch: false, webFetch: false }); registry.register(createTerminalTool(new PersistentTerminalRuntime()));
  registry.register(createTaskCreateTool()); registry.register(createTaskWaitTool()); registry.register(createTaskOutputTool());
  const dispose = bindRemoteTools(registry, workspace, projectKey);
  release = () => { dispose(); connection.dispose(); };
  const history = new WorkspaceCheckpoints(projectKey, home), store = await getCheckpointStore(projectKey, home);
  const context: PilotDeckToolRuntimeContext = { cwd: root, projectKey, sessionId: 'session', turnId: 'turn', fileHistory: history,
    permissionMode: 'bypassPermissions', permissionContext: { cwd: root, mode: 'bypassPermissions', additionalWorkingDirectories: [], canPrompt: false, bypassAvailable: true, rules: { allow: [], deny: [], ask: [] } } };
  const invoke = (name: string, input: unknown) => registry.get(name)!.execute(input, context);
  return { root, home, workspace, projectKey, connection, call, registry, history, store, context, invoke, dispose };
}

test('external changes wake the registered remote workspace watcher', options, async t => {
  const { root, workspace } = await fixture(t);
  const watched = await workspace.call('fs.watch', { waitMs: 0 });
  await mkdir(join(root, 'external'));
  await writeFile(join(root, 'external', 'outside.txt'), 'external writer');
  const changed = await workspace.call('fs.watch', { cursor: watched.cursor, waitMs: 4000 });
  assert.notEqual(changed.cursor, watched.cursor, 'external filesystem mutations wake the remote watcher');
  assert.equal(changed.changed, true);
});

test('remote writes allow overwriting an unread file under the default snapshot policy', options, async t => {
  const { root, invoke } = await fixture(t);
  await writeFile(join(root, 'a.txt'), 'before');
  await invoke('write_file', { file_path: 'a.txt', content: 'after' });
  assert.equal(await readFile(join(root, 'a.txt'), 'utf8'), 'after');
});

test('strict remote writes require a snapshot and restore the previous content', options, async t => {
  const { root, projectKey, history, store, context, invoke } = await fixture(t);
  context.writeSnapshotPolicy = 'strict';
  await writeFile(join(root, 'a.txt'), 'before\n');
  await history.beginTurn('session', 'turn', []);
  await assert.rejects(invoke('write_file', { file_path: 'a.txt', content: 'unsafe' }), /Read the current/);
  assert.equal(await readFile(join(root, 'a.txt'), 'utf8'), 'before\n');
  await invoke('read_file', { file_path: 'a.txt' });
  await invoke('edit_file', { file_path: 'a.txt', old_string: 'before', new_string: 'after' });
  const summary = (await history.finishTurn('complete'))!;
  assert.equal(await readFile(join(root, 'a.txt'), 'utf8'), 'after\n');
  assert.equal(existsSync(join(projectKey, 'a.txt')), false, 'workspace writes never reach the local metadata directory');
  assert.equal((await store.diff('session', summary.id, 'a.txt')).oldContent, 'before\n');
  await store.restore('session', (await store.preview('session', summary.id)).id);
  assert.equal(await readFile(join(root, 'a.txt'), 'utf8'), 'before\n');
});

test('remote uploads and user saves enforce project and version boundaries', options, async t => {
  const { root, home, workspace, projectKey, registry } = await fixture(t);
  await writeFile(join(root, 'a.txt'), 'before\n');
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
});

test('remote project instructions refresh and enforce size and entry limits', options, async t => {
  const { root, home, workspace, projectKey } = await fixture(t);
  const empty = await workspace.call('fs.instructions');
  assert.deepEqual(empty.entries, []);
  assert.deepEqual(await workspace.call('fs.instructions', { known: empty.version }), { version: empty.version });
  const rules = join(root, '.pilotdeck', 'rules');
  await mkdir(rules, { recursive: true });
  await writeFile(join(root, 'PILOTDECK.md'), 'Synthetic remote instruction');
  await writeFile(join(root, '.pilotdeck', 'PILOTDECK.md'), 'nested');
  await writeFile(join(root, 'PILOTDECK.local.md'), 'last');
  await writeFile(join(rules, 'b.md'), 'second');
  await writeFile(join(rules, 'a.md'), 'first');
  const populated = await workspace.call('fs.instructions', { known: empty.version });
  assert.deepEqual(populated.entries.map((e: { content: string }) => e.content),
    ['Synthetic remote instruction', 'nested', 'first', 'second', 'last']);
  await writeFile(join(rules, 'ignore.txt'), 'ignored');
  assert.deepEqual(await workspace.call('fs.instructions', { known: populated.version }), { version: populated.version });
  await writeFile(join(rules, 'a.md'), 'other');
  const changedRules = await workspace.call('fs.instructions', { known: populated.version });
  assert.equal(changedRules.entries[2].content, 'other');
  await writeFile(join(rules, 'huge.md'), 'x'.repeat(128_001));
  await assert.rejects(workspace.call('fs.instructions'), /instruction limit/);
  await rm(join(rules, 'huge.md'));
  for (let n = 0; n < 100; n++) await writeFile(join(rules, 'z' + n + '.md'), 'rule');
  const capped = await workspace.call('fs.instructions');
  assert.equal(capped.entries.length, 103);
  assert.equal(capped.entries.at(-1).content, 'last');
  await rm(join(root, '.pilotdeck'), { recursive: true });
  await rm(join(root, 'PILOTDECK.local.md'));
  assert.equal((await workspace.call('fs.instructions', { known: changedRules.version })).entries.length, 1);
  assert.ok((await new RemoteInstructionDiscovery(projectKey, home, workspace).discover()).some(layer => layer.content.includes('Synthetic remote instruction')));
});

test('remote Git staging verifies large files and submodule fingerprints', options, async t => {
  const { root, workspace, projectKey } = await fixture(t);
  await writeFile(join(root, 'a.txt'), 'user\n');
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
});

test('remote checkpoints batch shard observations and detect large file changes', options, async t => {
  const { root, connection, call, history, store, invoke } = await fixture(t);
  // The observation cost must not grow by one round trip per shard.
  const calls: string[] = [];
  const snapshots: any[] = [];
  connection.call = async (method, params, options) => {
    calls.push(method);
    const result = await call(method, params, options);
    if (method === 'fs.checkpoint') snapshots.push(result.entries);
    return result;
  };
  await mkdir(join(root, 'shards'));
  await Promise.all(Array.from({ length: 48 }, (_, index) =>
    writeFile(join(root, 'shards', String(index)), Buffer.alloc(1024))));
  await writeFile(join(root, 'download.log'), Buffer.alloc(8 * 1024 * 1024, 65));
  await history.beginTurn('session', 'model-check', []);
  await invoke('bash', { command: 'ls -la' });
  assert.equal(calls.filter(m => m.startsWith('fs.')).length, 0);
  await invoke('bash', { command: 'printf new > shards/5; printf changed >> download.log' });
  assert.deepEqual(calls.filter(m => m.startsWith('fs.')), ['fs.checkpoint', 'fs.checkpoint']);
  const entry = (i: number, path: string) => snapshots[i].find((item: any) => item.path === path);
  assert.ok(entry(0, 'shards/4').data);
  assert.equal(entry(1, 'shards/4').data, undefined, 'known content is not retransmitted');
  assert.ok(entry(1, 'shards/5').data);
  assert.equal(entry(0, 'download.log').data, undefined);
  assert.notEqual(entry(0, 'download.log').stamp, entry(1, 'download.log').stamp);
  const observed = (await history.finishTurn('complete'))!;
  assert.equal((await store.diff('session', observed.id, 'shards/5')).newContent, 'new');
  const changes = (await store.readCheckpoint(observed.id, 'session')).changes!;
  assert.deepEqual(changes.map(change => change.path), ['download.log', 'shards/5']);
  assert.equal(changes[0].after.kind, 'unprotected');
  await rm(join(root, 'shards'), { recursive: true });
  await rm(join(root, 'download.log'));
  connection.call = call;
});

test('lost command observation retains the checkpoint lease through reconnect', options, async t => {
  const { workspace, history, store, invoke } = await fixture(t);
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
});

test('checkpoint budgets distinguish cache directories and unchanged files', options, async t => {
  const { root, history, store, invoke } = await fixture(t);
  await history.beginTurn('session', 'cache-named-file', []);
  await invoke('bash', { command: 'mkdir -p .cache; echo ignored > .cache/temp; echo report > coverage' });
  const report = (await history.finishTurn('complete'))!;
  assert.deepEqual((await store.readCheckpoint(report.id, 'session')).changes!.map(c => c.path), ['coverage']);

  // Move the preview boundary without changing any existing file.
  await mkdir(join(root, 'budget'));
  for (const file of ['a', 'b', 'c']) await writeFile(join(root, 'budget', file), Buffer.alloc(300000, 65));
  await history.beginTurn('session', 'budget-shift', []);
  await invoke('bash', { command: 'head -c 300000 /dev/zero > budget/0' });
  const shifted = (await history.finishTurn('complete'))!;
  assert.deepEqual((await store.readCheckpoint(shifted.id, 'session')).changes!.map(c => c.path), ['budget/0']);
  await rm(join(root, 'budget'), { recursive: true });
});

test('oversized trees retain bounded checkpoints and allow explicit restore', options, async t => {
  const { root, connection, call, history, store, invoke } = await fixture(t);
  // A deep tree triggers the same bounded fallback as a large home directory.
  const deep = Array(66).fill('d').join('/');
  const large = join(root, 'unbounded');
  await mkdir(join(large, deep), { recursive: true });
  const watch = await new SshWorkspace(connection, large).call('fs.watch', { waitMs: 0 });
  assert.equal(watch.manual, true);
  const excluded = join(root, 'filtered');
  await mkdir(join(excluded, '.cache', deep), { recursive: true });
  const filtered = new SshWorkspace(connection, excluded);
  assert.ok((await filtered.call('fs.watch', { waitMs: 0 })).cursor);
  assert.deepEqual((await filtered.call('fs.checkpoint')).entries, []);
  await writeFile(join(excluded, 'page1'), 'a');
  await writeFile(join(excluded, 'page2'), 'b');
  const pageOne = await filtered.call('fs.list', { limit: 2 });
  assert.equal(pageOne.nextOffset, 2);
  const pageTwo = await filtered.call('fs.list', { limit: 2, offset: pageOne.nextOffset });
  assert.equal(pageTwo.nextOffset, undefined);
  assert.deepEqual([...pageOne.entries, ...pageTwo.entries].map(e => e.name).sort(), ['.cache', 'page1', 'page2']);

  let scans = 0;
  connection.call = async (method, params, options) => {
    if (method === 'fs.checkpoint') scans++;
    return call(method, params, options);
  };
  await history.beginTurn('session', 'over-limit', []);
  const guarded = await history.trackCommand({ background: true });
  assert.equal(store.busy, true, 'an unobserved writer still owns the lease');
  await guarded();
  assert.equal(store.busy, false);
  const query = await invoke('bash', { command: 'printf queried; pwd' });
  assert.match((query.content[0] as any).text, /queried.*[\s\S]*exceeds the scan limit/);
  assert.equal(scans, 1, 'do not repeatedly scan the same oversized tree within a turn');
  const limited = (await history.finishTurn('complete'))!;
  assert.equal(limited.status, 'incomplete');
  assert.deepEqual(limited.changes, []);
  await history.beginTurn('session', 'large-explicit', []);
  await invoke('write_file', { file_path: 'explicit.txt', content: 'protected' });
  const explicit = (await history.finishTurn('complete'))!;
  const restored = await store.restore('session', (await store.preview('session', explicit.id)).id);
  assert.equal(existsSync(join(root, 'explicit.txt')), false);
  await store.restore('session', (await store.undoPreview('session', restored.id, { mode: 'files' })).id);
  assert.equal(await readFile(join(root, 'explicit.txt'), 'utf8'), 'protected');
  assert.equal(scans, 1, 'remote restore and undo only back up selected files');
  await rm(large, { recursive: true });
  await rm(excluded, { recursive: true });
  await history.beginTurn('session', 'growing-tree', []);
  const finishGrowing = await history.trackCommand();
  await mkdir(join(large, deep), { recursive: true });
  await finishGrowing();
  const grown = (await history.finishTurn('complete'))!;
  assert.equal(grown.status, 'incomplete');
  assert.deepEqual(grown.changes, [], 'a partial after-scan cannot turn existing files into deletions');
  await rm(large, { recursive: true });
  connection.call = call;
});

test('aborting checkpoint observation releases the writer', options, async t => {
  const { history, store } = await fixture(t);
  const controller = new AbortController();
  await history.beginTurn('session', 'cancel-observation', []);
  const finish = await history.trackCommand({ signal: controller.signal });
  assert.equal(store.busy, true);
  controller.abort();
  await finish();
  assert.equal(store.busy, false);
  assert.equal((await history.finishTurn('complete'))!.status, 'incomplete');
});

test('remote task output is owner scoped, bounded and replayable', options, async t => {
  const { workspace, projectKey, invoke } = await fixture(t);
  const task = (await invoke('task_create', { command: 'printf start; sleep 0.2; printf finished' })).data as any;
  const waited = (await invoke('task_wait', { taskId: task.taskId, timeoutMs: 5000 })).data as any;
  assert.equal(waited.status, 'completed'); assert.equal(waited.content, 'startfinished');
  const summaryRows = (await workspace.call('process.tasks', { project: basename(projectKey) })).tasks;
  assert.equal(summaryRows.length, 1);
  assert.equal(summaryRows[0].id, task.taskId);
  assert.equal(summaryRows[0].exitCode, 0);
  assert.ok(summaryRows[0].pid > 0 && summaryRows[0].startedAt > 0);
  assert.deepEqual(Object.keys(summaryRows[0]).sort(), ['exitCode', 'id', 'pid', 'startedAt']);
  assert.deepEqual((await workspace.call('process.tasks', { project: 'unrelated' })).tasks, []);
  const pagedTask = (await invoke('task_create', { command: 'printf ABCD; sleep 0.2; printf EFGHIJ' })).data as any;
  const firstResult = await invoke('task_wait', { taskId: pagedTask.taskId, timeoutMs: 5000, maxBytes: 4 });
  const firstPage = firstResult.data as any;
  assert.equal(firstPage.content, 'ABCD'); assert.equal(firstPage.nextOffset, 4); assert.equal(firstPage.totalBytes, 10);
  assert.equal(firstPage.truncated, false, 'a bounded page does not mean the retained output was lost');
  assert.match((firstResult.content[0] as any).text, /nextOffset=4 totalBytes=10/);
  const page = async (taskId: string, offset?: number, maxBytes = 4) => (await invoke('task_output', { taskId, offset, maxBytes })).data as any;
  assert.deepEqual(await page(pagedTask.taskId, 0), await page(pagedTask.taskId), 'omitted offsets start at zero, including after task_wait');
  const secondPage = await page(pagedTask.taskId, firstPage.nextOffset);
  assert.equal(secondPage.content, 'EFGH'); assert.equal(secondPage.nextOffset, 8);
  const lastPage = await page(pagedTask.taskId, secondPage.nextOffset);
  assert.equal(lastPage.content, 'IJ'); assert.equal(lastPage.nextOffset, 10);
  assert.equal((await page(pagedTask.taskId, lastPage.nextOffset)).content, '');
  assert.equal((await page(pagedTask.taskId, 4)).content, 'EFGH', 'explicit offsets can replay a page');
  await assert.rejects(workspace.observeOutput('another-owner', pagedTask.taskId, 0, 4), /belong/);

  const mixedTask = (await invoke('task_create', { command: 'printf stdout; printf stderr >&2; printf tail' })).data as any;
  const mixed = (await invoke('task_wait', { taskId: mixedTask.taskId, timeoutMs: 5000 })).data as any;
  assert.equal(mixed.totalBytes, 16); assert.ok(mixed.content.includes('stdout')); assert.ok(mixed.content.includes('stderr'));
  let combined = '', mixedOffset = 0;
  while (mixedOffset < mixed.totalBytes) {
    const chunk = await page(mixedTask.taskId, mixedOffset, 3);
    combined += chunk.content; assert.ok(chunk.nextOffset > mixedOffset); mixedOffset = chunk.nextOffset;
  }
  assert.equal(combined, mixed.content, 'one cursor replays both streams without duplication or omission');
  const stderrTask = (await invoke('task_create', { command: 'printf diagnostic >&2; exit 7' })).data as any;
  const stderrPage = (await invoke('task_wait', { taskId: stderrTask.taskId, maxBytes: 3 })).data as any;
  assert.equal(stderrPage.status, 'failed'); assert.equal(stderrPage.content, 'dia'); assert.equal(stderrPage.nextOffset, 3);
  assert.equal((await page(stderrTask.taskId, 3, 100)).content, 'gnostic');

  const largeTask = (await invoke('task_create', { command: "head -c 70000 /dev/zero | tr '\\0' x" })).data as any;
  const largePage = (await invoke('task_wait', { taskId: largeTask.taskId, maxBytes: 40000 })).data as any;
  assert.equal(largePage.content, 'x'.repeat(40000)); assert.equal(largePage.nextOffset, 40000); assert.equal(largePage.totalBytes, 70000);
  assert.equal((await page(largeTask.taskId, largePage.nextOffset, 40000)).content, 'x'.repeat(30000), 'pages spanning RPC chunks preserve the remainder');
  const evictedTask = (await invoke('task_create', { command: "head -c 300000 /dev/zero | tr '\\0' y" })).data as any;
  const evicted = (await invoke('task_wait', { taskId: evictedTask.taskId, maxBytes: 4 })).data as any;
  assert.equal(evicted.totalBytes, 300000); assert.equal(evicted.truncated, true);
  assert.equal(evicted.nextOffset, 300000 - 256 * 1024 + 4); assert.equal(evicted.content, 'yyyy');
  const retained = await page(evictedTask.taskId, evicted.nextOffset);
  assert.equal(retained.truncated, false); assert.equal(retained.nextOffset, evicted.nextOffset + 4);
  await assert.rejects(invoke('bash', { command: 'printf diagnostic >&2; exit 7' }), (error: any) => error.code === 'tool_execution_failed' && error.details.exitCode === 7);
});

test('finite terminal leases settle while services survive session retirement', options, async t => {
  const { root, projectKey, workspace, history, store, invoke, dispose } = await fixture(t);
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
});

test('a missing remote registration refuses local fallback', options, async t => {
  const { home, projectKey } = await fixture(t);
  await rm(join(projectKey, 'remote-project.json'));
  assert.throws(() => readRemoteProject(projectKey, home), /refusing local fallback/);
});
