import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readFile, readdir, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { bindRemoteTools } from '../../src/runtime/workspace/remoteTools.js';
import { SshConnection, SshWorkspace } from '../../src/runtime/workspace/SshWorkspace.js';
import { createBuiltinRegistry } from '../../src/tool/registry/createBuiltinRegistry.js';
import { createAgentProjectSessionStorage } from '../../src/session/storage/ProjectSessionStorage.js';
import { writeRecoveryTranscript } from '../../src/session/transcript/RecoveryTranscript.js';
import type { PilotDeckToolExecutionOutput, PilotDeckToolRuntimeContext } from '../../src/tool/protocol/types.js';

const text = (result: PilotDeckToolExecutionOutput) => result.content.filter(c => c.type === 'text').map(c => c.text).join('\n');
const version = (bytes: Buffer) => createHash('sha256').update(bytes).digest('hex');
async function fixture(t: TestContext) {
  const home = await realpath(await mkdtemp(join(tmpdir(), 'pilotdeck-remote-tools-')));
  const projectKey = join(home, 'remote', 'projects', 'fixture');
  await mkdir(projectKey, { recursive: true });
  const connection = new SshConnection({ id: 'fixture', host: 'example.test', name: 'Fixture' });
  const workspace = new SshWorkspace(connection, '/srv/synthetic');
  const files = new Map<string, Buffer>();
  const reads: string[] = [];
  workspace.read = async path => {
    reads.push(path);
    const bytes = files.get(path); assert.ok(bytes, `Unexpected remote read: ${path}`);
    return { bytes, version: version(bytes) };
  };
  workspace.write = async (path, bytes, expected) => {
    assert.equal(expected, files.has(path) ? version(files.get(path)!) : null);
    files.set(path, bytes); return { version: version(bytes) };
  };
  workspace.call = async () => ({ processes: [] }) as any;
  const registry = createBuiltinRegistry({ agent: false, webSearch: false, webFetch: false });
  const dispose = bindRemoteTools(registry, workspace, projectKey);
  t.after(async () => { dispose(); connection.dispose(); await rm(home, { recursive: true, force: true }); });
  const context: PilotDeckToolRuntimeContext = {
    sessionId: 'synthetic', turnId: 'turn', cwd: workspace.location.rootPath, projectKey,
    permissionMode: 'default', permissionContext: { cwd: workspace.location.rootPath, mode: 'default',
      additionalWorkingDirectories: [], canPrompt: false, bypassAvailable: false, rules: { allow: [], deny: [], ask: [] } },
  };
  const invoke = (name: string, input: unknown, ctx = context) => registry.get(name)!.execute(input, ctx);
  return { home, projectKey, files, reads, context, invoke };
}

test('remote large-file and ranged reads authorize version-checked edits without a 64 KB ceiling', async t => {
  const f = await fixture(t);
  f.files.set('large.txt', Buffer.from(('x'.repeat(69) + '\n').repeat(1000)));
  await f.invoke('read_file', { file_path: 'large.txt' });
  await f.invoke('edit_file', { file_path: 'large.txt', old_string: 'x'.repeat(69), new_string: 'after', replace_all: true });
  assert.equal(f.files.get('large.txt')!.toString(), 'after\n'.repeat(1000));
  f.files.set('large.txt', Buffer.from('external change\n'));
  await assert.rejects(f.invoke('edit_file', { file_path: 'large.txt', old_string: 'external', new_string: 'unsafe' }), /Read the current file/);
  await f.invoke('read_file', { file_path: 'large.txt', offset: 1, limit: 1 });
  await f.invoke('edit_file', { file_path: 'large.txt', old_string: 'external', new_string: 'fresh' });
  assert.equal(f.files.get('large.txt')!.toString(), 'fresh change\n');
  assert.deepEqual(await readdir(join(f.projectKey, '.pilotdeck', 'remote-read')), [], 'temporary read payloads are removed');
});

test('remote long-line pages advance with server paths and keep edits guarded by the read version', async t => {
  const f = await fixture(t);
  const line = 'A'.repeat(4000) + 'B'.repeat(4000) + 'C'.repeat(220000);
  f.files.set('logs/long.jsonl', Buffer.from(line + '\r\nnext line\n'));
  const first = await f.invoke('read_file', { file_path: '/srv/synthetic/logs/long.jsonl' });
  assert.equal((first.data as any).nextCharOffset, 4000);
  assert.match(text(first), /"file_path":"logs\/long.jsonl"/);
  assert.doesNotMatch(text(first), /remote-read/);
  const second = await f.invoke('read_file', { file_path: 'logs/long.jsonl', offset: 1, char_offset: 4000 });
  assert.match(text(second), /^1\|BBBB/);
  assert.doesNotMatch(text(second), /AAAA/);
  assert.equal((second.data as any).nextCharOffset, 8000);
  const last = await f.invoke('read_file', { file_path: 'logs/long.jsonl', offset: 1, char_offset: line.length - 4000 });
  assert.equal((last.data as any).nextCharOffset, undefined);
  assert.equal((last.data as any).nextOffset, 2);
  await f.invoke('edit_file', { file_path: 'logs/long.jsonl', old_string: 'B'.repeat(4000), new_string: 'edited page' });
  assert.ok(f.files.get('logs/long.jsonl')!.includes('edited page'));
  await assert.rejects(f.invoke('read_file', { file_path: 'logs/long.jsonl', char_offset: -1 }), /non-negative integer/);
  assert.deepEqual(await readdir(join(f.projectKey, '.pilotdeck', 'remote-read')), []);
});

test('remote sessions read and search only explicitly registered local recovery files and their own tool results', async t => {
  const f = await fixture(t);
  const storage = createAgentProjectSessionStorage({ projectRoot: f.projectKey, pilotHome: f.home, sessionId: f.context.sessionId });
  await mkdir(dirname(storage.transcriptPath), { recursive: true });
  await writeFile(storage.transcriptPath, JSON.stringify({ sequence: 1, type: 'user', synthetic: 'recovery-marker' }) + '\n');
  const recovery = await writeRecoveryTranscript(storage.transcriptPath);
  f.context.allowedReadFiles = [storage.transcriptPath, recovery];
  f.context.fileHistory = { readVersion: async () => { throw new Error('Local recovery files must not query remote checkpoints'); } } as any;
  assert.match(text(await f.invoke('read_file', { file_path: recovery })), /recovery-marker/);
  assert.match(text(await f.invoke('grep', { path: recovery, pattern: 'recovery-marker', output_mode: 'content' })), /recovery-marker/);
  assert.deepEqual(f.reads, [], 'registered local files never dispatch remote RPC');
  const unregistered = join(dirname(recovery), 'other-session.jsonl');
  await writeFile(unregistered, 'private-other-session');
  for (const path of [unregistered, dirname(recovery)]) {
    await assert.rejects(f.invoke('read_file', { file_path: path }), /outside this remote workspace/);
    await assert.rejects(f.invoke('grep', { path, pattern: 'private' }), /outside this remote workspace/);
  }
  const toolResult = join(storage.toolResultsDir, 'result.txt');
  await mkdir(dirname(toolResult), { recursive: true }); await writeFile(toolResult, 'tool-result-marker');
  assert.match(text(await f.invoke('read_file', { file_path: toolResult })), /tool-result-marker/);
  assert.match(text(await f.invoke('grep', { path: toolResult, pattern: 'tool-result-marker', output_mode: 'content' })), /tool-result-marker/);
  await assert.rejects(f.invoke('read_file', { file_path: toolResult }, { ...f.context, sessionId: 'other' }), /outside this remote workspace/);
  await assert.rejects(f.invoke('write_file', { file_path: recovery, content: 'unsafe' }), /outside this remote workspace/);
  assert.match(await readFile(recovery, 'utf8'), /recovery-marker/);
});

test('Linux-only filenames are not interpreted as native client paths', async t => {
  const f = await fixture(t);
  const remotePath = 'nested/..\\..\\CON:record.jsonl';
  f.files.set(remotePath, Buffer.from('A'.repeat(4000) + 'B'.repeat(220000)));
  const result = await f.invoke('read_file', { file_path: remotePath });
  assert.ok(text(result).includes(JSON.stringify({ file_path: remotePath, offset: 1, char_offset: 4000 })));
  assert.deepEqual(f.reads, [remotePath]);
  assert.deepEqual(await readdir(f.projectKey), ['.pilotdeck']);
  assert.deepEqual(await readdir(join(f.projectKey, '.pilotdeck', 'remote-read')), []);
});
