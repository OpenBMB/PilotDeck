import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { createAgentProjectSessionStorage, readAgentProjectSessionPersistence } from '../../src/session/storage/ProjectSessionStorage.ts';
import { forkWebSession } from '../../src/web/server/forkSession.ts';

const deferred = () => { let resolve; const promise = new Promise(done => { resolve = done; }); return { promise, resolve }; };
for (const boundary of ['source-acquisition', 'source-restore']) {
  test(`W6 native fork retains admitted identity and cut across ${boundary}`, async () => {
    const root = join(process.env.W6_ARTIFACT_ROOT, boundary); await mkdir(root, { recursive: true });
    const options = { projectRoot: root, pilotHome: root };
    const source = createAgentProjectSessionStorage({ ...options, sessionId: 'original-source' });
    for (const turnId of ['first', 'later']) {
      await source.transcript.recordAcceptedInput('original-source', turnId,
        [{ role: 'user', content: [{ type: 'text', text: turnId + '-input' }] }]);
      await source.transcript.recordDurableMessage('original-source', turnId,
        { role: 'assistant', content: [{ type: 'text', text: turnId + '-answer' }] });
      await source.transcript.recordTurnResult('original-source', turnId, { type: 'success', sessionId: 'original-source', turnId,
        stopReason: 'completed', usage: {}, permissionDenials: [], turns: 1,
        startedAt: '2026-10-25T00:00:00Z', completedAt: '2026-10-25T00:01:00Z' });
    }
    const originalEntries = (await source.restore()).entries;
    const cut = originalEntries.find(entry => entry.type === 'assistant_message' && entry.turnId === 'first');
    const later = originalEntries.find(entry => entry.type === 'assistant_message' && entry.turnId === 'later');
    await source.dispose();
    const entered = deferred(), release = deferred(), opened = [], executionSources = [];
    let fileRestores = 0;
    const input = { sessionKey: 'original-source', projectKey: root, fromEntryId: cut.entryId,
      operationId: 'original-operation', title: 'Original title', restoreFiles: false };
    const originalInput = structuredClone(input);
    const pending = forkWebSession(input, { ...options,
      storageForSession: async sessionId => {
        opened.push(sessionId);
        const storage = createAgentProjectSessionStorage({ ...options, sessionId });
        if (sessionId !== 'original-source') return storage;
        if (boundary === 'source-acquisition') { entered.resolve(); await release.promise; return storage; }
        return { ...storage, restore: async () => { entered.resolve(); await release.promise; return storage.restore(); } };
      },
      executionStorageFork: async sourceSessionKey => { executionSources.push(sourceSessionKey);
        return { async commit() {}, async rollback() {} }; },
      restoreForkFiles: async () => { fileRestores++; return { status: 'restored' }; },
    });
    await entered.promise;
    Object.assign(input, { sessionKey: 'caller-replacement', projectKey: root + '-replacement', fromEntryId: later.entryId,
      operationId: 'caller-operation', title: 'Caller title', restoreFiles: true, resumeAt: true });
    release.resolve();
    let fork, failure;
    try { fork = await pending; } catch (error) { failure = error; }
    const parent = await readAgentProjectSessionPersistence({ ...options, sessionId: 'original-source' });
    const child = fork ? await readAgentProjectSessionPersistence({ ...options, sessionId: fork.newSessionKey }) : undefined;
    const metadata = child?.entries.findLast(entry => entry.type === 'session_metadata')?.metadata;
    const observed = { boundary, failure: failure ? { code: failure.code, message: failure.message } : null,
      opened, executionSources, fileRestores, parentOriginalPrefix: parent.entries.slice(0, originalEntries.length),
      parentOperationIds: parent.entries.flatMap(entry => entry.metadata?.forkOperation?.operationId ?? []),
      childSource: metadata?.parentSessionId, childTitle: metadata?.title,
      childHasLaterTurn: child?.entries.some(entry => entry.turnId === 'later'),
      callerMutationRetained: input.sessionKey === 'caller-replacement' };
    await writeFile(join(root, 'evidence.json'), JSON.stringify({ originalInput, observed }, null, 2) + '\n');
    console.log('W6_FORK_INPUT_ADMISSION ' + JSON.stringify({ ...observed, parentOriginalPrefix: undefined }));
    assert.equal(failure, undefined);
    assert.deepEqual(observed.executionSources, ['original-source']);
    assert.equal(observed.childSource, 'original-source'); assert.equal(observed.childTitle, 'Original title');
    assert.equal(observed.childHasLaterTurn, false); assert.equal(fileRestores, 0);
    assert.deepEqual(observed.parentOriginalPrefix, originalEntries);
    assert.deepEqual(observed.parentOperationIds, ['original-operation', 'original-operation']);
    assert.equal(observed.callerMutationRetained, true);
  });
}
