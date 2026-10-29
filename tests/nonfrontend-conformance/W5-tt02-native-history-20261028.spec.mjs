import assert from 'node:assert/strict';
import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { createServer } from 'node:net';
import { join } from 'node:path';
import test from 'node:test';
import { createAgentLoopSidecarRuntimeFactory } from '../../src/agent/modules/transport/agentLoopSidecarClient.js';
import { createSidecarModuleComposition } from '../../src/agent/modules/transport/sidecarHostModulePorts.js';
import { createTcpAgentLoopSidecarConnectionFactory } from '../../src/agent/modules/transport/tcpAgentLoopSidecarConnection.js';
import { createDefaultPermissionContext } from '../../src/permission/index.js';
import { createAgentProjectSessionStorage } from '../../src/session/storage/ProjectSessionStorage.js';
import { commitTranscript } from '../../src/agent/runtime/context/CommitReceipt.js';
import { runToolTransitionPeer } from './fixtures/W6-tool-transition-peer.mjs';

function gate() {
  let release;
  const promise = new Promise(resolve => { release = resolve; });
  return { promise, release };
}

test('W5 TT02 TCP native transcript ACK and delivery hold the original terminal without replay', async () => {
  const root = await mkdtemp(join(process.env.TMPDIR, 'w5-tt02-native-'));
  const sessionId = 'tt02-native-session', turnId = 'tt02-native-turn';
  const storageOptions = { projectRoot: root, pilotHome: root, sessionId };
  const storage = createAgentProjectSessionStorage(storageOptions);
  const appended = gate(), ack = gate(), deliveryEntered = gate(), deliveryRelease = gate();
  const server = createServer(socket => { runToolTransitionPeer(socket, socket); });
  let cold;
  const counts = { effect: 0, observer: 0, commit: 0, nativeAppends: 0, delivery: 0 };
  const events = [];
  let running;
  try {
    await storage.restore();
    await storage.transcript.recordAcceptedInput(sessionId, turnId,
      [{ role: 'user', content: [{ type: 'text', text: 'original input' }] }]);
    const append = storage.persistence.append.bind(storage.persistence);
    storage.persistence.append = async entry => {
      counts.nativeAppends++;
      await append(entry);
      appended.release();
      await ack.promise;
    };
    await new Promise((resolve, reject) => {
      server.once('error', reject);
      server.listen(0, '127.0.0.1', resolve);
    });
    const connection = createTcpAgentLoopSidecarConnectionFactory({ host: '127.0.0.1', port: server.address().port });
    const modules = createSidecarModuleComposition({
      model: { async prepare({ request }) { return { request, provider: 'test', model: 'test' }; }, async *stream() {} },
      toolExecution: { list: () => [{ name: 'tt02-tool', description: 'TT02 controlled effect', kind: 'custom',
        inputSchema: { type: 'object' }, isReadOnly: () => false, isConcurrencySafe: () => false }], async executeAll(calls) {
        counts.effect++;
        return [{ type: 'success', toolCallId: calls[0].id, toolName: 'tt02-tool',
          content: [{ type: 'text', text: 'effect once' }], startedAt: 'now', completedAt: 'now' }];
      } },
    });
    let receipt;
    const descriptor = message => ({ sessionId, turnId, expectedEntries: [{ type: 'assistant_message', message }] });
    const factory = createAgentLoopSidecarRuntimeFactory({ connect: input => connection(input),
      transportObserver: { observe(value) { console.log('W5_TT02_NATIVE_STAGE', value.type); } },
      capabilityResultObserver: { async onCapabilityResults() { counts.observer++; } } });
    const runner = factory({ sidecarModules: modules, config: {
      agentLoop: { preset: 'legacy' }, provider: 'test', model: 'test', cwd: root, permissionMode: 'default',
      permissionContext: createDefaultPermissionContext({ cwd: root, canPrompt: false }),
    } });
    running = (async () => {
      for await (const event of runner.run({ turn: { sessionId, turnId, messages: [] },
        execution: { identity: { runId: 'tt02-native-run', operationId: 'tt02-native-operation' } },
        host: { persistence: {
          async commitMessage(message, operationId) {
            counts.commit++;
            assert.equal(operationId, 'tt02-commit');
            receipt = await commitTranscript(storage.transcript, operationId, message,
              () => storage.transcript.recordDurableMessage(sessionId, turnId, message), descriptor(message));
            return receipt;
          },
          async onDurableMessage(message) {
            counts.delivery++;
            assert.equal(receipt.confirmation, 'entries');
            const found = await storage.transcript.queryCommitEntries('tt02-commit');
            assert.equal(found.length, 1);
            assert.equal(found[0].message.role, message.role);
            assert.deepEqual(found[0].message.content, message.content);
            assert.deepEqual(message.metadata, { moduleId: 'tt02-peer' });
            deliveryEntered.release();
            await deliveryRelease.promise;
          },
        } },
      })) events.push(event);
    })();
    // Observe rejection immediately while the test waits on native append/ACK gates.
    const observed = running.then(() => ({ error: null }), error => ({ error }));
    await Promise.race([appended.promise, observed.then(result => {
      throw result.error ?? new Error('Runner finished before native append');
    })]);
    console.log('W5_TT02_NATIVE_STAGE', 'native-appended');
    const bytes = await readFile(storage.transcriptPath, 'utf8');
    const rows = bytes.trim().split('\n').map(JSON.parse);
    assert.deepEqual(rows.map(row => row.type), ['accepted_input', 'assistant_message']);
    assert.equal(rows[1].runtimeCommit.operationId, 'tt02-commit');
    assert.equal(rows[1].parentEntryId, rows[0].entryId);
    assert.equal(rows[1].sequence, 2);
    assert.equal(storage.transcript.snapshotState().sequence, 1);
    assert.equal(receipt, undefined);
    assert.equal(counts.delivery, 0);
    assert.equal(events.some(event => event.type === 'turn_completed'), false);
    ack.release();
    await Promise.race([deliveryEntered.promise, observed.then(result => {
      throw result.error ?? new Error('Runner finished before delivery');
    })]);
    assert.equal(events.some(event => event.type === 'turn_completed'), false);
    assert.equal(storage.transcript.snapshotState().sequence, 2);
    assert.deepEqual(receipt.entries, [{ entryId: rows[1].entryId, sequence: 2, recordKind: 'assistant_message' }]);
    deliveryRelease.release();
    assert.equal((await observed).error, null);
    assert.equal(events.filter(event => event.type === 'turn_completed').length, 1);
    assert.equal(events.at(-1).result.type, 'success');
    assert.deepEqual(counts, { effect: 1, observer: 1, commit: 1, nativeAppends: 1, delivery: 1 });
    await storage.dispose();
    cold = createAgentProjectSessionStorage(storageOptions);
    await cold.restore();
    let coldAppends = 0, coldSaves = 0;
    cold.persistence.append = async () => { coldAppends++; assert.fail('Cold confirmation must be read-only'); };
    const recovered = await commitTranscript(cold.transcript, 'tt02-commit', rows[1].message,
      () => { coldSaves++; }, descriptor(rows[1].message));
    assert.equal(recovered.receiptId, receipt.receiptId);
    assert.deepEqual(recovered.entries, receipt.entries);
    assert.deepEqual([coldAppends, coldSaves], [0, 0]);
    assert.equal(await readFile(storage.transcriptPath, 'utf8'), bytes);
    await writeFile(process.env.W5_TT02_NATIVE_REPORT, JSON.stringify({ counts, nativeRows: 2,
      receipt, recovered, coldAppends, coldSaves, terminalCount: 1,
      scope: 'Actual TCP sidecar and native JSONL storage, explicit test-owned persistence adapter, graceful same-process storage replacement; no default selector, restart, crash or fsync claim.' }, null, 2));
  } finally {
    ack.release(); deliveryRelease.release();
    await running?.catch(() => undefined);
    await cold?.dispose().catch(() => undefined);
    await storage.dispose().catch(() => undefined);
    await new Promise(resolve => server.close(resolve));
  }
});
