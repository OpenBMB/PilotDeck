import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtemp, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { AgentLoop } from '../../src/agent/loop/AgentLoop.js';
import { TurnRunner } from '../../src/agent/turn/TurnRunner.js';
import { createSidecarAgentTurnCapabilities } from '../../src/agent/runtime/createSidecarAgentTurnCapabilities.js';
import { createDefaultPermissionContext } from '../../src/permission/index.js';
import type { AgentRuntimeConfig } from '../../src/agent/runtime/AgentRuntimeConfig.js';
import { JsonlTranscriptWriter } from '../../src/session/transcript/JsonlTranscriptWriter.js';
import { readTranscript } from '../../src/session/transcript/TranscriptReader.js';
import { commitLoopPluginStateHistory, readLoopPluginStateHistory } from '../../src/session/plugins/LoopPluginStateHistory.js';
import { RuntimeObservation, type RuntimeRecord } from '../../src/agent/runtime/observation/RuntimeObservation.js';

const sessionId = 'w2-plugin-ack', turnId = 'original-turn', operationId = `${turnId}:plugin-state`;
const mode = process.env.W2_PLUGIN_ACK_WORKER;
const file = process.env.W2_PLUGIN_ACK_FILE!;

if (mode === 'produce') {
  const writer = new JsonlTranscriptWriter({ path: file });
  const save = writer.recordSessionEvent.bind(writer);
  const ackLoss = new Error('W2 injected snapshot post-append ACK loss');
  let refused = 0, applies = 0, sends = 0;
  writer.recordSessionEvent = async (sid, tid, event) => {
    await save(sid, tid, event);
    if (event.type === 'session_metadata' && event.metadata.loopPluginStateHistory) {
      const persisted = (await readTranscript(file)).entries;
      assert.equal(persisted.filter(e => e.type === 'turn_result').length, 1);
      const snapshot = persisted.at(-1)!;
      assert.equal(snapshot.runtimeCommit?.operationId, operationId);
      assert.ok(snapshot.runtimeCommit?.receiptId);
      refused++;
      throw ackLoss;
    }
  };
  const records: RuntimeRecord[] = [];
  const observation = new RuntimeObservation({}, { emit: record => records.push(record) });
  const config: AgentRuntimeConfig = { provider: 'fixture', model: 'fixture', cwd: process.cwd(),
    permissionMode: 'default', permissionContext: createDefaultPermissionContext({ cwd: process.cwd(), canPrompt: false }),
    agentLoop: { preset: 'minimal', plugins: [{ id: 'ack-plugin' }] } };
  const loop = new AgentLoop(config, createSidecarAgentTurnCapabilities(config, { ports: {
    model: { prepare: async ({ request }) => ({ request, provider: 'fixture', model: 'fixture' }), async *stream() {
      sends++; yield { type: 'text_delta', text: 'controlled answer' }; yield { type: 'message_end', finishReason: 'stop' };
    } }, toolExecution: { list: () => [], executeAll: async () => { throw new Error('No tools selected'); } },
  } }), [{ id: 'ack-plugin', apiVersion: 2, create: () => ({ hooks: { beforeRequest() {
    applies++;
    return { effects: [{ type: 'commitMessage', message: { role: 'user', content: [{ type: 'text', text: 'original-plugin-effect' }] } }] };
  } }, snapshot: () => ({ version: 1, value: { applied: applies } }) }) }]);
  const runner = new TurnRunner({ snapshotFileState: () => ({}), run: input => loop.run(input) }, writer,
    undefined, undefined, undefined, { cwd: process.cwd(), transcriptPath: file, collectFileArtifacts: false },
    { autoGenerateSessionTitle: false });
  const iterator = runner.run({ sessionId, turnId, messages: [], input: { type: 'text', text: 'one original turn' }, observation });
  let completed = 0;
  while (true) {
    const next = await iterator.next();
    if (next.done) { assert.equal(next.value.result.type, 'success'); break; }
    if (next.value.type === 'turn_completed') completed++;
  }
  assert.equal(refused, 1); assert.equal(applies, 1); assert.equal(sends, 1); assert.equal(completed, 1);
  const unknown = records.filter(r => r.name === 'operation.commit-unconfirmed' && r.data.operationId === operationId);
  assert.equal(unknown.length, 1);
  assert.equal(unknown[0].data.confirmation, 'unknown');
  assert.equal(records.filter(r => r.name === 'plugin_state_save_failed' && r.data.completeness === 'incomplete').length, 1);
  const entries = (await readTranscript(file)).entries;
  assert.equal(entries.filter(e => e.type === 'turn_result').length, 1);
  assert.equal(entries.filter(e => e.runtimeCommit?.operationId === operationId).length, 1);
  const saved = entries.find(e => e.runtimeCommit?.operationId === operationId)!;
  // Exit without closing the writer only after the complete append and unknown outcome were observed.
  await new Promise<void>(resolve => process.stdout.write('W2_ACK_RESULT ' + JSON.stringify({ refused, applies, sends, completed,
    unknown: true, receiptId: saved.runtimeCommit!.receiptId, entryId: saved.entryId, sequence: saved.sequence }) + '\n', () => resolve()));
  process.exit(73);
} else if (mode === 'recover') {
  const before = await readFile(file);
  const history = await readTranscript(file);
  assert.deepEqual(history.diagnostics, []);
  const tail = history.entries.at(-1)!;
  const restored = readLoopPluginStateHistory(history.entries, sessionId, { entryId: tail.entryId!, sequence: tail.sequence });
  assert.equal(restored.status, 'restored');
  if (restored.status !== 'restored') throw new Error('Expected saved plugin state');
  assert.deepEqual(restored.snapshot.state, { 'ack-plugin': { version: 1, value: { applied: 1 } } });
  const original = history.entries.find(e => e.runtimeCommit?.operationId === operationId)!;
  const writer = new JsonlTranscriptWriter({ path: file });
  writer.restoreState(tail.sequence, tail.entryId!);
  let appendAttempts = 0;
  writer.recordSessionEvent = async () => { appendAttempts++; throw new Error('Recovery must query original receipt, not append'); };
  const input = { writer, readHistory: () => readTranscript(file), sessionId, turnId, operationId,
    anchor: restored.snapshot.anchor, state: restored.snapshot.state };
  const receipt = await commitLoopPluginStateHistory(input);
  assert.equal(receipt.confirmation, 'entries');
  assert.equal(receipt.receiptId, original.runtimeCommit!.receiptId);
  assert.deepEqual(receipt.entries, [{ entryId: original.entryId, sequence: original.sequence, recordKind: 'session_metadata' }]);
  assert.deepEqual(await commitLoopPluginStateHistory(input), receipt);
  await assert.rejects(commitLoopPluginStateHistory({ ...input, state: {} }), /payload conflict/);
  assert.equal(appendAttempts, 0);
  await writer.close();
  assert.deepEqual(await readFile(file), before);
  assert.equal(history.entries.filter(e => e.type === 'durable_message' && e.message.content.some(b => b.type === 'text' && b.text === 'original-plugin-effect')).length, 1);
  console.log('W2_ACK_RESULT ' + JSON.stringify({ receiptId: receipt.receiptId, appendAttempts, effectFacts: 1, bytesUnchanged: true }));
} else {
  test('3b05 plugin snapshot post-append ACK loss survives producer exit and cold original-receipt recovery without reapply or append', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'w2-plugin-ack-'));
    const transcript = join(directory, 'session.jsonl');
    const run = (worker: string) => spawnSync(process.execPath, ['--import', 'tsx', fileURLToPath(import.meta.url)], {
      cwd: process.cwd(), env: { ...process.env, W2_PLUGIN_ACK_WORKER: worker, W2_PLUGIN_ACK_FILE: transcript },
      encoding: 'utf8', timeout: 30000,
    });
    const producer = run('produce');
    assert.equal(producer.status, 73, producer.stdout + producer.stderr); assert.equal(producer.signal, null);
    const result = (output: string) => {
      const line = output.split('\n').find(l => l.startsWith('W2_ACK_RESULT ')); assert.ok(line);
      return JSON.parse(line.slice('W2_ACK_RESULT '.length));
    };
    const produced = result(producer.stdout);
    assert.deepEqual({ ...produced, receiptId: '', entryId: '', sequence: 0 },
      { refused: 1, applies: 1, sends: 1, completed: 1, unknown: true, receiptId: '', entryId: '', sequence: 0 });
    const recovered = run('recover');
    assert.equal(recovered.status, 0, recovered.stdout + recovered.stderr); assert.equal(recovered.signal, null);
    const recovery = result(recovered.stdout);
    assert.deepEqual(recovery, { receiptId: produced.receiptId, appendAttempts: 0, effectFacts: 1, bytesUnchanged: true });
    console.log(JSON.stringify({ producerExit: producer.status, recoveryExit: recovered.status, produced, recovery }));
  });
}
