import assert from 'node:assert/strict';
import test from 'node:test';
import { existsSync } from 'node:fs';
import { mkdir, readFile, readdir, writeFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { GatewaySessionHistoryBundle } from '../../src/cli/GatewaySessionHistoryBundle.ts';
import { createAgentProjectSessionStorage } from '../../src/session/storage/ProjectSessionStorage.ts';
import { nodeProjectSessionForkPort } from '../../src/session/fork/NodeProjectSessionForkPort.ts';
import { forkWebSession } from '../../src/web/server/forkSession.ts';

async function fixture(name, relocated = true) {
  const root = join(process.env.W6_ARTIFACT_ROOT, name);
  const projectRoot = join(root, 'project'), pilotHome = join(root, 'home');
  const storageHome = relocated ? join(root, 'relocated') : pilotHome;
  const create = sessionId => createAgentProjectSessionStorage({ projectRoot, pilotHome: storageHome, sessionId });
  const source = create('source');
  await source.transcript.recordAcceptedInput('source', 'turn', [{ role: 'user', content: [{ type: 'text', text: 'prompt' }] }]);
  await source.transcript.recordDurableMessage('source', 'turn', { role: 'assistant', content: [{ type: 'text', text: 'answer' }] });
  const entries = (await source.persistence.load()).entries;
  await source.dispose();
  const acquired = [];
  const options = { fallbackProjectRoot: projectRoot, pilotHome, now: () => new Date('2026-10-26T00:00:00Z'),
    sessionCatalog: { async list() { return []; } }, transactionOwner: { instanceId: name, pid: process.pid },
    sessionForkPort: nodeProjectSessionForkPort,
    resolveStorage({ sessionId }) {
      const storage = create(sessionId), row = { storage, disposed: 0 };
      acquired.push(row);
      return { ...storage, async dispose() { row.disposed++; await storage.dispose(); } };
    } };
  return { root, projectRoot, pilotHome, source, entries, acquired, options,
    input: { sessionKey: 'source', fromEntryId: entries[1].entryId, resumeAt: true, operationId: 'operation' } };
}

for (const relocated of [false, true]) test(`Native layout fork, cold query, retry and missing target ${relocated}`, async () => {
  const f = await fixture(`operation-${relocated}`, relocated), calls = [];
  const selected = Object.fromEntries(['queryOperation', 'prepareOperation', 'fork', 'completeOperation'].map(method =>
    [method, async function(input) {
      assert.equal(this, selected); assert.equal(input.chatDir, f.source.chatDir); calls.push(method);
      return nodeProjectSessionForkPort[method](input);
    }]));
  const options = { ...f.options, sessionForkPort: selected };
  const result = await new GatewaySessionHistoryBundle(options).forkSession(f.input);
  assert.deepEqual(calls, ['queryOperation', 'prepareOperation', 'fork', 'completeOperation']);
  assert.equal(result.recovery.history.status, 'restored');
  const target = f.acquired[1].storage;
  const raw = await readFile(target.transcriptPath, 'utf8');
  const rows = raw.trim().split('\n').map(JSON.parse);
  assert.ok(rows.every(row => row.sessionId === result.newSessionKey && row.transcriptFormatVersion === 1));
  assert.equal(rows.at(-1).metadata.parentSessionId, 'source');
  assert.equal(rows.at(-1).parentEntryId, f.entries[1].entryId);
  const cold = new GatewaySessionHistoryBundle(options);
  assert.deepEqual((await cold.queryForkOperation(f.input)).result, result);
  assert.deepEqual(await cold.forkSession(f.input), result);
  assert.equal(f.acquired.length, 4);
  assert.ok(f.acquired.every(row => row.disposed === 1));
  await rm(target.transcriptPath);
  assert.equal((await cold.queryForkOperation(f.input)).status, 'result_unknown');
  assert.ok(f.acquired.every(row => row.disposed === 1));
});

test('Native invalid source or target layout refuses before provider writes and releases leases', async () => {
  for (const position of ['source', 'target']) {
    const f = await fixture(`invalid-${position}`), original = f.options.resolveStorage;
    f.options.resolveStorage = input => {
      const storage = original(input);
      return (input.sessionId === 'source') === (position === 'source')
        ? { ...storage, fileHistoryDir: join(f.root, 'arbitrary-history') } : storage;
    };
    f.options.sessionForkPort = { async fork() { assert.fail('invalid layout reached provider'); } };
    await assert.rejects(new GatewaySessionHistoryBundle(f.options).forkSession({ ...f.input, operationId: undefined }),
      error => error.code === 'fork_unsupported_storage');
    assert.ok(f.acquired.every(row => row.disposed === 1));
    assert.equal(f.acquired.length, position === 'source' ? 1 : 2);
    if (position === 'target') assert.equal(existsSync(f.acquired[1].storage.transcriptPath), false);
  }
});

test('Native auxiliary transform preserves original error and rolls back provider and execution', async () => {
  const f = await fixture('rollback'), primary = new Error('original auxiliary transform'), calls = [];
  await mkdir(f.source.subagentsDir, { recursive: true });
  await writeFile(join(f.source.subagentsDir, 'child.jsonl'), JSON.stringify(f.entries[0]) + '\n');
  const options = { ...f.options,
    retargetExecutionEntry(entry) { if (entry.sessionId === 'source') throw primary; return entry; },
    executionStorageFork: async () => ({ async commit() { assert.fail('must not commit'); },
      async rollback() { calls.push('rollback'); } }) };
  await assert.rejects(new GatewaySessionHistoryBundle(options).forkSession({ ...f.input, operationId: undefined }), error => error === primary);
  assert.deepEqual(calls, ['rollback']);
  assert.equal(existsSync(f.acquired[1].storage.transcriptPath), false);
  assert.equal(existsSync(join(f.source.chatDir, f.acquired[1].storage.subagentsDir.split('/').at(-2))), false);
  assert.ok(f.acquired.every(row => row.disposed === 1));
  assert.equal((await readdir(f.source.chatDir)).some(name => name.endsWith('.fork.tmp')), false);
});

test('Legacy explicit replacement delegates copy methods; missing transaction and operation refuse before effects', async () => {
  const f = await fixture('legacy'), calls = [];
  const options = { projectRoot: f.projectRoot, pilotHome: f.pilotHome,
    storageForSession(id) {
      const source = id === 'source';
      return { externalTranscriptStore: true, chatDir: f.source.chatDir,
        transcriptPath: join(f.root, 'external', id), subagentsDir: join(f.root, id, 'subagents'),
        fileHistoryDir: join(f.root, id, 'history'), toolResultsDir: join(f.root, id, 'tools'),
        async restore() { return { entries: f.entries, diagnostics: [] }; },
        async dispose() { calls.push(source ? 'source-dispose' : 'target-dispose'); },
        ...(!source ? Object.fromEntries(['copyTranscriptSidechains', 'copyFileHistoryBackups', 'copyToolResultArtifacts',
          'replaceTranscript'].map(method => [method, async () => { calls.push(method); }])) : {}) };
    } };
  const result = await forkWebSession({ ...f.input, operationId: undefined }, options);
  assert.equal(result.auxiliary.completeness, 'incomplete');
  assert.deepEqual(calls, ['copyTranscriptSidechains', 'copyFileHistoryBackups', 'copyToolResultArtifacts',
    'replaceTranscript', 'source-dispose', 'target-dispose']);
  calls.length = 0;
  await assert.rejects(forkWebSession(f.input, options), error => error.code === 'fork_operation_unavailable');
  assert.deepEqual(calls, ['source-dispose']);
  calls.length = 0;
  const original = options.storageForSession;
  options.storageForSession = id => { const storage = original(id); delete storage.replaceTranscript; return storage; };
  await assert.rejects(forkWebSession({ ...f.input, operationId: undefined }, options), error => error.code === 'fork_unsupported_storage');
  assert.deepEqual(calls, ['source-dispose', 'target-dispose']);
});

test('Native target collision preserves sentinel and performs no execution commit', async () => {
  const f = await fixture('collision'), original = f.options.resolveStorage;
  const sentinel = 'existing transcript';
  f.options.resolveStorage = async input => {
    const storage = original(input);
    if (input.sessionId !== 'source') {
      await mkdir(storage.chatDir, { recursive: true });
      await writeFile(storage.transcriptPath, sentinel);
    }
    return storage;
  };
  await assert.rejects(new GatewaySessionHistoryBundle(f.options).forkSession({ ...f.input, operationId: undefined }), /already exists/);
  assert.equal(await readFile(f.acquired[1].storage.transcriptPath, 'utf8'), sentinel);
  assert.ok(f.acquired.every(row => row.disposed === 1));
});
