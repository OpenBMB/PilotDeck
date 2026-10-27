import assert from 'node:assert/strict';
import path from 'node:path';
import fs from 'node:fs/promises';
import test from 'node:test';
import { createAgentProjectSessionStorage } from '../../src/session/storage/ProjectSessionStorage.ts';
import { nodeProjectSessionForkPort as port } from '../../src/session/fork/NodeProjectSessionForkPort.ts';
import { commitTranscript } from '../../src/agent/runtime/context/CommitReceipt.ts';
import { commitLoopPluginStateHistory, retargetLoopPluginStateHistoryEntry } from '../../src/session/plugins/LoopPluginStateHistory.ts';

test('provider plugin cut retains original state and refuses a different or later snapshot in relocated layout', async () => {
  const root = path.join(process.env.W1_ARTIFACT_ROOT, 'plugin');
  const options = { projectRoot: root, pilotHome: path.join(root, 'home'), chatDir: path.join(root, 'native') };
  const source = createAgentProjectSessionStorage({ ...options, sessionId: 'source' });
  try {
    const result = { type: 'success', sessionId: 'source', turnId: 'first', stopReason: 'completed', usage: {}, permissionDenials: [], turns: 1,
      startedAt: '2026-10-20T00:00:00.000Z', completedAt: '2026-10-20T00:00:00.001Z' };
    await commitTranscript(source.transcript, 'first:result', result, () => source.transcript.recordTurnResult('source', 'first', result),
      { sessionId: 'source', turnId: 'first', expectedEntries: [{ type: 'turn_result', result }] });
    const anchor = (await source.persistence.load()).entries[0];
    await commitLoopPluginStateHistory({ writer: source.transcript, readHistory: () => source.persistence.load(), sessionId: 'source', turnId: 'first',
      anchor: { entryId: anchor.entryId, sequence: anchor.sequence }, state: { counter: { version: 1, value: 7 } }, operationId: 'first:plugins' });
    const entries = (await source.persistence.load()).entries, last = entries.at(-1);
    const sourcePosition = { entryId: last.entryId, sequence: last.sequence };
    const target = entries.map(entry => {
      const retargeted = retargetLoopPluginStateHistoryEntry(entry, 'source', 'target');
      return { ...retargeted, sessionId: 'target', ...(retargeted.type === 'turn_result' ? { result: { ...retargeted.result, sessionId: 'target' } } : {}) };
    });
    const before = await fs.readFile(source.transcriptPath);
    const altered = structuredClone(target);
    altered.at(-1).metadata.loopPluginStateHistory.state.counter.value = 9;
    altered.at(-1).runtimeCommit.input = structuredClone(altered.at(-1).metadata.loopPluginStateHistory);
    await assert.rejects(port.fork({ ...options, sourceSessionId: 'source', targetSessionId: 'target', sourcePosition, entries: altered }), /plugin state does not match/);
    await assert.rejects(port.fork({ ...options, sourceSessionId: 'source', targetSessionId: 'target', sourcePosition,
      entries: [...target, { ...target.at(-1), entryId: 'late', sequence: last.sequence + 1 }] }), /plugin state saved after/);
    const fork = await port.fork({ ...options, sourceSessionId: 'source', targetSessionId: 'target', sourcePosition, entries: target });
    assert.equal(fork.recovery.plugins.status, 'restored');
    assert.ok(before.equals(await fs.readFile(source.transcriptPath)));
  } finally { await source.dispose(); }
});
