import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readFile, readdir, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { bindRemoteTools } from '../../src/runtime/workspace/remoteTools.js';
import { SshConnection, SshWorkspace } from '../../src/runtime/workspace/SshWorkspace.js';
import { createBuiltinRegistry } from '../../src/tool/registry/createBuiltinRegistry.js';
import { createGlobTool } from '../../src/tool/builtin/glob.js';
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
    writeSnapshotPolicy: 'strict',
    sessionId: 'synthetic', turnId: 'turn', cwd: workspace.location.rootPath, projectKey,
    permissionMode: 'default', permissionContext: { cwd: workspace.location.rootPath, mode: 'default',
      additionalWorkingDirectories: [], canPrompt: false, bypassAvailable: false, rules: { allow: [], deny: [], ask: [] } },
  };
  const invoke = (name: string, input: unknown, ctx = context) => registry.get(name)!.execute(input, ctx);
  return { home, projectKey, files, reads, context, invoke, workspace };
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

for (const policy of [undefined, 'off', 'warn', 'strict'] as const) {
  test(`remote snapshot policy ${policy ?? 'default off'} retains publication version checks`, async t => {
    const f = await fixture(t);
    f.context.writeSnapshotPolicy = policy;
    f.files.set('target.txt', Buffer.from('initial'));
    const write = () => f.invoke('write_file', { file_path: 'target.txt', content: 'written' });
    if (policy === 'strict') await assert.rejects(write(), /Read the current file/);
    else assert.equal(text(await write()).includes('Warning:'), policy === 'warn');
    await f.invoke('read_file', { file_path: 'target.txt' });
    f.files.set('target.txt', Buffer.from('external'));
    const edit = () => f.invoke('edit_file', { file_path: 'target.txt', old_string: 'external', new_string: 'edited' });
    if (policy === 'strict') await assert.rejects(edit(), /Read the current file/);
    else {
      assert.equal(text(await edit()).includes('Warning:'), policy === 'warn');
      assert.equal(f.files.get('target.txt')!.toString(), 'edited');
      assert.doesNotMatch(text(await write()), /Warning:/);
      await assert.rejects(f.invoke('edit_file', { file_path: 'target.txt', old_string: 'absent', new_string: 'bad' }), /old_string must match/);
    }
    await f.invoke('read_file', { file_path: 'target.txt' });
    f.workspace.write = async () => { throw new Error('VERSION_CONFLICT'); };
    await assert.rejects(write(), /VERSION_CONFLICT/);
  });
}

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


test('remote notebook edits clear execution results, preserve format and insert before cell zero without an id', async t => {
  const f = await fixture(t);
  f.files.set('test.ipynb', Buffer.from(JSON.stringify({ nbformat: 4, nbformat_minor: 4, cells: [
    { cell_type: 'code', source: 'print(1)', execution_count: 7, outputs: [{ text: '1' }], metadata: {} },
    { cell_type: 'markdown', source: 'second', metadata: {} },
  ] })));
  const cells = () => JSON.parse(f.files.get('test.ipynb')!.toString()).cells;
  await f.invoke('read_file', { file_path: 'test.ipynb' });
  await f.invoke('edit_notebook', { notebook_path: 'test.ipynb', cell_id: 'cell-0', new_source: 'print(2)' });
  assert.equal(cells()[0].source, 'print(2)'); assert.equal(cells()[0].execution_count, null); assert.deepEqual(cells()[0].outputs, []);
  await f.invoke('edit_notebook', { notebook_path: 'test.ipynb', edit_mode: 'insert', cell_type: 'markdown', new_source: 'first' });
  assert.deepEqual(cells().map((cell: any) => cell.source), ['first', 'print(2)', 'second']);
  assert.equal(cells()[0].id, undefined, 'nbformat 4.4 does not require cell ids');
  await f.invoke('edit_notebook', { notebook_path: 'test.ipynb', cell_id: 'cell-1', cell_type: 'markdown', new_source: 'converted' });
  assert.equal('outputs' in cells()[1], false); assert.equal('execution_count' in cells()[1], false);
  await f.invoke('edit_notebook', { notebook_path: 'test.ipynb', cell_id: 'cell-1', cell_type: 'code', new_source: 'print(3)' });
  assert.deepEqual(cells()[1].outputs, []); assert.equal(cells()[1].execution_count, null);
  await assert.rejects(f.invoke('edit_notebook', { notebook_path: 'test.ipynb', new_source: 'invalid' }), /cell_id is required/);
});

test('remote glob resolves absolute and brace patterns on every client OS and rejects escapes', async t => {
  const f = await fixture(t);
  const files = ['src/a.ts', 'src/b.js', 'src/c.md'];
  const bases: string[] = [];
  f.workspace.call = async (_method, params) => { bases.push(String(params?.path)); return { entries: files.map(path => ({ path })) } as any; };
  const glob = async (input: unknown) => (await f.invoke('glob', input)).data as any;
  assert.deepEqual((await glob({ pattern: 'src/*.ts' })).files, ['src/a.ts']);
  assert.deepEqual((await glob({ pattern: '/srv/synthetic/src/*.ts' })).files, ['src/a.ts']);
  assert.deepEqual((await glob({ path: 'src', pattern: '*.{ts,js}' })).files, ['src/a.ts', 'src/b.js']);
  assert.deepEqual((await glob({ pattern: '/srv/synthetic/src/*.{ts,js}', limit: 1 })), { files: ['src/a.ts'], count: 2, truncated: true });
  assert.deepEqual(bases, ['.', 'src', 'src', 'src']);
  await assert.rejects(glob({ pattern: '/outside/*.ts' }), /outside/);
});

test('remote bash propagates nonzero exits and diagnostics as tool failures', async t => {
  const f = await fixture(t);
  f.workspace.run = async () => ({ processId: 'failed', stdout: 'partial output', stderr: 'failure details', exitCode: 7, truncated: false });
  await assert.rejects(f.invoke('bash', { command: 'exit 7' }), (error: any) => {
    assert.equal(error.code, 'tool_execution_failed'); assert.equal(error.details.exitCode, 7);
    assert.equal(error.details.stdout, 'partial output'); assert.equal(error.details.stderr, 'failure details'); return true;
  });
});

test('remote glob character classes, escapes, braces and recursive patterns match local glob results', async t => {
  const f = await fixture(t);
  const files = ['src/a.ts', 'src/b.ts', 'src/Z.ts', 'src/3.ts', 'src/-.ts', 'src/[a].ts', 'src/.hidden.ts',
    'src/file0.ts', 'src/file9.ts', 'src/filex.ts', 'src/nested/a.ts', 'src/nested/b.js', 'docs/a.ts'];
  const localRoot = join(f.home, 'local');
  for (const path of files) {
    const target = join(localRoot, path); await mkdir(dirname(target), { recursive: true }); await writeFile(target, 'fixture');
  }
  f.workspace.call = async (_method, params) => ({ entries: files.filter(path => params?.path === '.' || path.startsWith(`${params?.path}/`)).map(path => ({ path })) }) as any;
  const local = createGlobTool();
  const localContext = { ...f.context, cwd: localRoot, projectKey: localRoot, permissionContext: { ...f.context.permissionContext, cwd: localRoot } };
  const cases = [
    { pattern: 'src/[a-z].ts' }, { pattern: 'src/[ab].ts' }, { pattern: 'src/[!a].ts' }, { pattern: 'src/[^a].ts' },
    { pattern: 'src/file[0-9].ts' }, { pattern: 'src/[-ab].ts' }, { pattern: 'src/[[]a].ts' },
    { pattern: 'src/**/[a-z].{ts,js}' }, { pattern: '*.ts' },
    { path: 'src', pattern: '[a-z].ts' }, { pattern: 'src/*.{ts,js}' },
  ];
  for (const input of cases) {
    const expected = (await local.execute(input, localContext)).data as any;
    const actual = (await f.invoke('glob', input)).data as any;
    assert.deepEqual(actual.files, expected.files.sort(), JSON.stringify(input));
  }
  const absolute = (await local.execute({ pattern: join(localRoot, 'src/[a-z].ts') }, localContext)).data as any;
  assert.deepEqual(((await f.invoke('glob', { pattern: '/srv/synthetic/src/[a-z].ts' })).data as any).files, absolute.files.sort());
  assert.deepEqual(((await f.invoke('glob', { pattern: 'src/\\[a\\].ts' })).data as any).files, ['src/[a].ts'], 'remote escapes always use Linux semantics');
  await assert.rejects(f.invoke('glob', { pattern: 'src/[z-a].ts' }));

  f.workspace.call = async () => ({ entries: files.map(path => ({ path, line: 1, text: 'fixture' })) }) as any;
  const filtered = await f.invoke('grep', { pattern: 'fixture', glob: 'src/[a-z].ts' });
  assert.match(text(filtered), /src\/a\.ts/); assert.match(text(filtered), /src\/b\.ts/);
  assert.doesNotMatch(text(filtered), /file0|nested|docs|src\/Z/);
});

test('literal diagnostics avoid scans while compound commands and writes retain checkpoint leases', async t => {
  const f = await fixture(t);
  let captured = 0, released = 0;
  const commands: string[] = [];
  f.workspace.run = async (_owner, command, options) => {
    commands.push(command);
    options?.onSpawn?.('fixture');
    return { processId: 'fixture', stdout: '', stderr: '', exitCode: 0, truncated: false };
  };
  f.context.fileHistory = { trackCommand: async () => {
    captured++;
    return async () => { released++; };
  } } as any;
  for (const command of ['pwd', 'screen -ls', 'ls -la', 'tail -c 2048 download.log']) await f.invoke('bash', { command });
  assert.equal(captured, 0);
  for (const command of ['ls > out', 'pwd; touch x', 'cat $(touch x)', 'screen -S x -X quit', 'ls\ntouch x']) await f.invoke('bash', { command });
  assert.equal(commands.length, 9);
  assert.equal(captured, 5);
  assert.equal(released, captured);
});

test('remote edit_file matches LF input against CRLF and preserves each original ending', async t => {
  const f = await fixture(t);
  f.files.set('mixed.txt', Buffer.from('one\r\ntwo\r\none\ntwo\n'));
  await f.invoke('read_file', { file_path: 'mixed.txt' });
  const input = { file_path: 'mixed.txt', old_string: 'one\ntwo', new_string: 'new\n$&' };
  await assert.rejects(f.invoke('edit_file', input), /exactly once/);
  await f.invoke('edit_file', { ...input, replace_all: true });
  assert.equal(f.files.get('mixed.txt')?.toString(), 'new\r\n$&\r\nnew\n$&\n');
});
