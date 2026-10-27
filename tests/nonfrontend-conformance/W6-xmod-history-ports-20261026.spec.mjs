import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir, readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { GatewaySessionHistoryBundle } from '../../src/cli/GatewaySessionHistoryBundle.ts';
import { createAgentProjectSessionStorage } from '../../src/session/storage/ProjectSessionStorage.ts';
import { nodeProjectSessionForkPort } from '../../src/session/fork/NodeProjectSessionForkPort.ts';
import { forkWebSession } from '../../src/web/server/forkSession.ts';

const now = () => new Date('2026-10-26T00:00:00.000Z');
const replacementTurnId = '99999999-9999-4999-8999-999999999999';

async function fixture(name, relocated = false) {
  const root = join(process.env.W6_ARTIFACT_ROOT, name);
  await mkdir(root, { recursive: true });
  const projectRoot = join(root, 'project');
  const pilotHome = join(root, 'pilot-home');
  const storageHome = relocated ? join(root, 'relocated-native') : pilotHome;
  const sessionId = 'xmod-source';
  const create = id => createAgentProjectSessionStorage({ projectRoot, pilotHome: storageHome, sessionId: id, now });
  const source = create(sessionId);
  await source.transcript.recordAcceptedInput(sessionId, 'turn-1', [
    { role: 'user', content: [{ type: 'text', text: 'original source' }] },
  ]);
  await source.transcript.recordDurableMessage(sessionId, 'turn-1', {
    role: 'assistant', content: [{ type: 'text', text: 'original answer' }],
  });
  await source.transcript.recordTurnResult(sessionId, 'turn-1', {
    type: 'success', sessionId, turnId: 'turn-1', stopReason: 'completed', usage: {},
    permissionDenials: [], turns: 1, startedAt: now().toISOString(), completedAt: now().toISOString(),
  });
  const entries = (await source.persistence.load()).entries;
  await source.dispose();
  const originalBytes = await readFile(source.transcriptPath, 'utf8');
  const acquired = [];
  const resolveStorage = ({ sessionId: id }) => {
    const storage = create(id);
    const row = { storage, disposals: 0 };
    acquired.push(row);
    return { ...storage, async dispose() { row.disposals += 1; await storage.dispose(); } };
  };
  const bundle = options => new GatewaySessionHistoryBundle({
    fallbackProjectRoot: projectRoot, pilotHome, now,
    sessionCatalog: { async list() { return []; } },
    transactionOwner: { instanceId: 'xmod-gateway', pid: process.pid },
    resolveStorage, ...options,
  });
  return { root, projectRoot, pilotHome, storageHome, sessionId, create, source, entries,
    originalBytes, acquired, resolveStorage, bundle };
}

for (const operationId of [undefined, 'selected-operation']) {
  test(`XMOD01 resolver retains original fork receiver and refusal ${operationId ?? 'without-operation'}`, async () => {
    const f = await fixture(`fork-${operationId ?? 'plain'}`);
    const refusal = new Error('original selected fork refused');
    const calls = [];
    const port = {
      async queryOperation(input) {
        assert.equal(this, port); calls.push('query');
        return { operationId: input.operationId, status: 'not_found' };
      },
      async prepareOperation(input) {
        assert.equal(this, port); calls.push('prepare');
        assert.equal(input.sourceStorage.transcriptPath, f.source.transcriptPath);
        return { operationId: input.operationId, status: 'pending', created: true };
      },
      async completeOperation() { calls.push('complete'); throw new Error('unexpected completion'); },
      async fork(input) {
        assert.equal(this, port); calls.push('fork');
        assert.equal(input.sourceSessionId, f.sessionId);
        assert.equal(input.sourcePosition.entryId, f.entries[1].entryId);
        assert.ok(input.entries.every(row => row.sessionId === input.targetSessionId));
        throw refusal;
      },
    };
    const bundle = f.bundle({ sessionForkPort: port, executionStorageFork: async () => ({
      async commit() { calls.push('execution-commit'); },
      async rollback() { calls.push('execution-rollback'); },
    }) });
    await assert.rejects(bundle.forkSession({ sessionKey: f.sessionId, fromEntryId: f.entries[1].entryId,
      ...(operationId ? { operationId } : {}) }), error => error === refusal);
    assert.deepEqual(calls, [...(operationId ? ['query', 'prepare'] : []), 'fork', 'execution-rollback']);
    assert.equal(await readFile(f.source.transcriptPath, 'utf8'), f.originalBytes);
    assert.equal(f.acquired.length, 2);
    assert.ok(f.acquired.every(row => row.disposals === 1));
    assert.equal(existsSync(f.acquired[1].storage.transcriptPath), false);
  });
}

test('XMOD01 fork query keeps original receiver and original falsy refusal', async () => {
  const f = await fixture('query-receiver');
  let calls = 0;
  const port = {
    async fork() { throw new Error('unexpected fork'); },
    async queryOperation(input) {
      assert.equal(this, port);
      assert.equal(input.chatDir, f.source.chatDir);
      calls += 1;
      if (calls === 2) throw false;
      return { operationId: input.operationId, status: 'result_unknown' };
    },
  };
  const bundle = f.bundle({ sessionForkPort: port });
  const input = { sessionKey: f.sessionId, operationId: 'query-only' };
  assert.deepEqual(await bundle.queryForkOperation(input), { operationId: 'query-only', status: 'result_unknown' });
  let rejected = false;
  try { await bundle.queryForkOperation(input); }
  catch (error) { rejected = true; assert.equal(error, false); }
  assert.equal(rejected, true);
  assert.equal(calls, 2);
  assert.equal(f.acquired.length, 2);
  assert.ok(f.acquired.every(row => row.disposals === 1));
});

test('XMOD01 resolver retains replacement prepare and finalize original refusals', async () => {
  const f = await fixture('replacement', true);
  const refusal = new Error('original replacement prepare refused');
  const calls = [];
  const port = {
    async prepare(input) {
      assert.equal(this, port); calls.push('prepare');
      assert.equal(input.chatDir, f.source.chatDir);
      assert.equal(input.originalEntries.length, f.entries.length);
      throw refusal;
    },
    async finalize(input) {
      assert.equal(this, port); calls.push('finalize');
      assert.equal(input.chatDir, f.source.chatDir);
      throw undefined;
    },
    recover() { throw new Error('unexpected recovery'); },
  };
  const bundle = f.bundle({ sessionReplacementPort: port });
  await assert.rejects(bundle.replaceLastTurn({ sessionKey: f.sessionId, expectedTurnId: 'turn-1', replacementTurnId }),
    error => error === refusal);
  let rejected = false;
  try { await bundle.finalizeLastTurnReplacement({ sessionKey: f.sessionId, transactionId: replacementTurnId, action: 'rollback' }); }
  catch (error) { rejected = true; assert.equal(error, undefined); }
  assert.equal(rejected, true);
  assert.deepEqual(calls, ['prepare', 'finalize']);
  assert.equal(await readFile(f.source.transcriptPath, 'utf8'), f.originalBytes);
  assert.ok(f.acquired.every(row => row.disposals === 1));
  assert.equal(f.acquired.length, 2);
  assert.deepEqual((await readdir(f.source.chatDir)).filter(name => /replacement|backup|journal/.test(name)), []);
});

for (const relocated of [false, true]) {
  test(`XMOD02 native transaction validates original source cut ${relocated ? 'relocated' : 'default'}`, async () => {
    const f = await fixture(`native-validation-${relocated}`, relocated);
    const forgedEntryId = 'not-in-original-source';
    const forgedEntries = [ { ...f.entries[0], entryId: forgedEntryId } ];
    const targetSessionId = 'direct-provider-control';
    await assert.rejects(nodeProjectSessionForkPort.fork({ projectRoot: f.projectRoot, pilotHome: f.storageHome,
      sourceSessionId: f.sessionId, targetSessionId,
      sourcePosition: { entryId: forgedEntryId, sequence: forgedEntries[0].sequence },
      entries: forgedEntries.map(row => ({ ...row, sessionId: targetSessionId })),
    }), /Fork source position does not match original history/);
    const storages = [];
    await assert.rejects(forkWebSession({ sessionKey: f.sessionId, fromEntryId: forgedEntryId, resumeAt: true }, {
      projectRoot: f.projectRoot, pilotHome: f.pilotHome, now,
      storageForSession(id) {
        const original = f.resolveStorage({ sessionId: id });
        storages.push(original);
        return id === f.sessionId ? { ...original, async restore() { return { entries: forgedEntries, diagnostics: [] }; } } : original;
      },
    }), /Fork source position does not match original history/);
    assert.equal(await readFile(f.source.transcriptPath, 'utf8'), f.originalBytes);
    assert.equal(storages.length, 2);
    assert.equal(existsSync(storages[1].transcriptPath), false);
    assert.ok(f.acquired.every(row => row.disposals === 1));
  });
}
