import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtemp, mkdir, writeFile, readFile, readdir, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { forkWebSession } from '../../src/web/server/forkSession.ts';

const stamp = '2026-10-23T00:00:00.000Z';
const input = { sessionKey: 'parent', fromEntryId: 'second' };
const entries = [
  { type: 'accepted_input', sessionId: 'parent', turnId: 'one', sequence: 1, createdAt: stamp, entryId: 'first',
    messages: [{ role: 'user', content: [{ type: 'text', text: 'first prompt' }] }] },
  { type: 'assistant_message', sessionId: 'parent', turnId: 'one', sequence: 2, createdAt: stamp,
    entryId: 'answer', parentEntryId: 'first', message: { role: 'assistant', content: [{ type: 'text', text: 'answer' }] } },
  { type: 'accepted_input', sessionId: 'parent', turnId: 'two', sequence: 3, createdAt: stamp,
    entryId: 'second', parentEntryId: 'answer',
    messages: [{ role: 'user', content: [{ type: 'text', text: 'second prompt' }] }] },
];
const deferred = () => { let resolve; const promise = new Promise(r => { resolve = r; }); return { promise, resolve }; };
async function fixture(t) {
  const root = await mkdtemp(join(process.env.W6_REMEDIATION_SNAPSHOT, '.w6-fork-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const calls = [];
  const storage = (name) => ({
    chatDir: join(root, 'chats'), transcriptPath: join(root, 'chats', name + '.jsonl'),
    subagentsDir: join(root, name, 'subagents'), fileHistoryDir: join(root, name, 'history'),
    toolResultsDir: join(root, name, 'tools'),
    async restore() { calls.push(name + ':restore'); return { entries, diagnostics: [] }; },
    async dispose() { calls.push(name + ':dispose'); },
  });
  const source = storage('source'), target = storage('target');
  const options = { projectRoot: join(root, 'project'), pilotHome: join(root, 'home'),
    storageForSession: async key => key === 'parent' ? source : target, now: () => new Date(stamp) };
  return { root, source, target, options, calls };
}

test('Legacy native fork publishes retargeted history and copies existing auxiliary bytes', async t => {
  const f = await fixture(t);
  for (const key of ['subagentsDir', 'fileHistoryDir', 'toolResultsDir']) {
    await mkdir(f.source[key], { recursive: true });
    await writeFile(join(f.source[key], 'original.bin'), Buffer.from([0, 1, 128, 255]));
  }
  const result = await forkWebSession(input, f.options);
  const written = (await readFile(f.target.transcriptPath, 'utf8')).trim().split('\n').map(JSON.parse);
  assert.deepEqual(written.map(e => e.type), ['accepted_input', 'assistant_message', 'session_metadata']);
  assert.ok(written.every(e => e.sessionId === result.newSessionKey));
  assert.equal(written[1].parentEntryId, 'first'); assert.equal(written[2].parentEntryId, 'answer');
  assert.equal(result.prefillText, 'second prompt');
  for (const key of ['subagentsDir', 'fileHistoryDir', 'toolResultsDir'])
    assert.deepEqual(await readFile(join(f.target[key], 'original.bin')), Buffer.from([0, 1, 128, 255]));
  assert.equal(result.auxiliary.completeness, 'incomplete');
  assert.ok(result.auxiliary.scopes.every(scope => scope.status === 'unavailable'));
  assert.equal(result.recovery.history.status, 'unavailable');
  assert.ok((await readdir(f.target.chatDir)).every(name => !name.endsWith('.fork.tmp')));
  assert.deepEqual(f.calls, ['source:restore', 'source:dispose', 'target:dispose']);
});

test('Native fallback refuses an existing target directory or transcript without replacing sentinel', async t => {
  for (const kind of ['directory', 'transcript']) {
    const f = await fixture(t);
    const path = kind === 'directory' ? join(f.root, 'target', 'sentinel') : f.target.transcriptPath;
    await mkdir(kind === 'directory' ? join(f.root, 'target') : f.target.chatDir, { recursive: true });
    await writeFile(path, 'owned elsewhere');
    await assert.rejects(forkWebSession(input, f.options), error => error.code === 'fork_target_exists');
    assert.equal(await readFile(path, 'utf8'), 'owned elsewhere');
    assert.deepEqual(f.calls, ['source:restore', 'source:dispose', 'target:dispose']);
  }
});

test('Native fallback accepts missing auxiliary directories and leaves no temporary transcript', async t => {
  const f = await fixture(t);
  await forkWebSession(input, f.options);
  assert.deepEqual(await readdir(f.target.chatDir), ['target.jsonl']);
  assert.deepEqual(await readdir(join(f.root, 'target')), []);
});

test('Unsupported external legacy storage refuses native fallback and releases both stores', async t => {
  const f = await fixture(t); f.target.externalTranscriptStore = true;
  await assert.rejects(forkWebSession(input, f.options), error => error.code === 'fork_unsupported_storage');
  await assert.rejects(readFile(f.target.transcriptPath), error => error.code === 'ENOENT');
  assert.deepEqual(f.calls, ['source:restore', 'source:dispose', 'target:dispose']);
});

test('Fork and rollback failures preserve exact including falsy primary causes and release stores', async t => {
  for (const primary of [undefined, null, false, 0, '', new Error('fork')]) {
    const f = await fixture(t); const rollback = new Error('rollback');
    f.options.sessionForkPort = { async fork() { f.calls.push('fork'); throw primary; } };
    f.options.executionStorageFork = async () => ({
      async commit() { assert.fail('must not commit'); },
      async rollback() { f.calls.push('rollback'); throw rollback; },
    });
    await assert.rejects(forkWebSession(input, f.options), error => {
      assert.ok(error instanceof AggregateError); assert.deepEqual(error.errors, [primary, rollback]);
      assert.equal(error.cause, primary); return true;
    });
    assert.deepEqual(f.calls, ['source:restore', 'fork', 'rollback', 'source:dispose', 'target:dispose']);
  }
});

test('Execution commit rejection rolls back once and retains provider completion ordering', async t => {
  const f = await fixture(t); const primary = new Error('commit');
  f.options.sessionForkPort = { async fork() { f.calls.push('fork'); } };
  f.options.executionStorageFork = async () => ({
    async commit() { f.calls.push('commit'); throw primary; },
    async rollback() { f.calls.push('rollback'); },
  });
  await assert.rejects(forkWebSession(input, f.options), error => error === primary);
  assert.deepEqual(f.calls, ['source:restore', 'fork', 'commit', 'rollback', 'source:dispose', 'target:dispose']);
});

test('Selected cleanup waits every sibling and aggregates exact failures after successful fork', async t => {
  const f = await fixture(t), gate = deferred(), entered = deferred();
  const sourceFailure = new Error('source cleanup'), targetFailure = false;
  f.options.sessionForkPort = { async fork() {} };
  f.source.dispose = async () => { entered.resolve(); await gate.promise; throw sourceFailure; };
  f.target.dispose = async () => { throw targetFailure; };
  let settled = false;
  const pending = forkWebSession(input, f.options).finally(() => { settled = true; });
  const rejection = assert.rejects(pending, error => {
    assert.ok(error instanceof AggregateError); assert.deepEqual(error.errors, [sourceFailure, targetFailure]); return true;
  });
  await entered.promise; await new Promise(resolve => setImmediate(resolve)); assert.equal(settled, false);
  gate.resolve(); await rejection;
});

test('One shared selected store disposes once while operation replay returns the original result', async t => {
  const f = await fixture(t), result = { newSessionKey: 'existing-target', prefillText: 'saved', carriedMessageCount: 0 };
  f.options.storageForSession = async () => f.source;
  f.options.sessionForkPort = {
    async queryOperation() { return { status: 'completed', payload: { fromEntryId: 'second', resumeAt: false, restoreFiles: false }, result }; },
    async prepareOperation() { assert.fail('must not prepare replay'); },
    async completeOperation() { assert.fail('must not complete replay'); },
    async fork() { assert.fail('must not fork replay'); },
  };
  assert.equal(await forkWebSession({ ...input, operationId: 'operation' }, f.options), result);
  assert.deepEqual(f.calls, ['source:dispose']);
});

test('Postcommit operation-confirmation failure remains exact without replay or execution rollback', async t => {
  const f = await fixture(t), primary = new Error('confirmation');
  f.options.sessionForkPort = {
    async queryOperation() { return { status: 'not_found' }; },
    async prepareOperation() { f.calls.push('prepare'); return { created: true }; },
    async fork() { f.calls.push('fork'); },
    async completeOperation() { f.calls.push('complete'); throw primary; },
  };
  f.options.executionStorageFork = async () => ({
    async commit() { f.calls.push('commit'); },
    async rollback() { assert.fail('must not undo confirmed commit'); },
  });
  await assert.rejects(forkWebSession({ ...input, operationId: 'operation' }, f.options), error => error === primary);
  assert.deepEqual(f.calls, ['source:restore', 'prepare', 'fork', 'commit', 'complete', 'source:dispose', 'target:dispose']);
});

test('Postcommit historical restore failure remains exact and leaves operation unconfirmed', async t => {
  const f = await fixture(t), primary = new Error('historical restore');
  const checkpoint = { type: 'file_snapshot_recorded', sessionId: 'parent', turnId: 'two', sequence: 4,
    createdAt: stamp, entryId: 'snapshot', messageId: 'two', timestamp: stamp,
    trackedFileBackups: { 'file.txt': { version: 1, backupTime: stamp, backupFileName: 'backup' } },
    expectedFileStates: { 'file.txt': { exists: true } } };
  f.source.restore = async () => { f.calls.push('source:restore'); return { entries: [...entries, checkpoint], diagnostics: [] }; };
  f.options.sessionForkPort = {
    async queryOperation() { return { status: 'not_found' }; },
    async prepareOperation() { f.calls.push('prepare'); return { created: true }; },
    async fork() { f.calls.push('fork'); },
    async completeOperation() { assert.fail('must not confirm a failed restoration'); },
  };
  f.options.executionStorageFork = async () => ({
    async commit() { f.calls.push('commit'); },
    async rollback() { assert.fail('restore follows commit'); },
  });
  f.options.restoreForkFiles = async request => {
    f.calls.push('restore-files');
    assert.equal(request.sourceSessionKey, 'parent'); assert.equal(request.messageId, 'two');
    assert.equal(request.entries.length, 1);
    assert.equal(request.entries[0].sessionId, request.targetSessionKey);
    assert.deepEqual(request.entries[0].trackedFileBackups, checkpoint.trackedFileBackups);
    throw primary;
  };
  await assert.rejects(forkWebSession({ ...input, restoreFiles: true, operationId: 'operation' }, f.options), error => error === primary);
  assert.deepEqual(f.calls, ['source:restore', 'prepare', 'fork', 'commit', 'restore-files', 'source:dispose', 'target:dispose']);
});

test('Legacy selected copy methods finish before transcript replacement and retain incomplete capabilities', async t => {
  const f = await fixture(t);
  for (const name of ['copyTranscriptSidechains', 'copyFileHistoryBackups', 'copyToolResultArtifacts'])
    f.target[name] = async request => {
      assert.equal(request.sourceStorage, f.source);
      assert.deepEqual(request.sourceTranscriptEntries.map(entry => entry.entryId), ['first', 'answer']);
      f.calls.push(name);
    };
  f.target.replaceTranscript = async selected => {
    f.calls.push('replace'); assert.equal(selected.length, 3);
    assert.ok(selected.every(entry => entry.sessionId !== 'parent'));
  };
  const result = await forkWebSession(input, f.options);
  assert.ok(result.auxiliary.scopes.every(scope => scope.reason === 'legacy_copy_result_unavailable'));
  assert.deepEqual(f.calls, ['source:restore', 'copyTranscriptSidechains', 'copyFileHistoryBackups',
    'copyToolResultArtifacts', 'replace', 'source:dispose', 'target:dispose']);
  await assert.rejects(readFile(f.target.transcriptPath), error => error.code === 'ENOENT');
});
